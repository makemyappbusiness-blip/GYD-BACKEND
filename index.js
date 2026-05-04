const express = require('express');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Enable compression (Gzip/Brotli) for text-based responses
app.use(compression());
app.use(cors());

// Define asset directories
const ASSETS_DIR = path.join(__dirname, '..', 'ASSEST AND VIDEO');
const TESTIMONIALS_DIR = path.join(__dirname, '..', 'TESTIMONIAL PHOTO');
const INSIGHTS_DIR = path.join(ASSETS_DIR, 'INSIGHT IMAGES');

/**
 * Image Optimization API
 * Dynamically resizes, compresses, and converts images to WebP.
 * WebP is ~30% smaller than JPEG/PNG, perfect for low-end devices.
 * 
 * Query Params:
 * - src: Filename (e.g., "Diagnose.png")
 * - w: Width in pixels (optional)
 * - q: Quality 1-100 (default 80)
 */
app.get('/api/image', async (req, res) => {
    const { src, w, q } = req.query;

    if (!src) {
        return res.status(400).json({ error: 'Image source (src) is required' });
    }

    // Search for the image in various directories
    let fullPath = null;
    const searchPaths = [
        path.join(ASSETS_DIR, src),
        path.join(TESTIMONIALS_DIR, src),
        path.join(INSIGHTS_DIR, src)
    ];

    for (const p of searchPaths) {
        if (fs.existsSync(p)) {
            fullPath = p;
            break;
        }
    }

    if (!fullPath) {
        return res.status(404).json({ error: 'Image not found: ' + src });
    }

    try {
        const width = parseInt(w) || null;
        const quality = parseInt(q) || 80;

        // Start Sharp pipeline
        let transform = sharp(fullPath);

        // Resize if width is provided (maintains aspect ratio)
        if (width) {
            transform = transform.resize({ width, withoutEnlargement: true });
        }

        // Convert to WebP with specified quality
        const buffer = await transform
            .webp({ quality })
            .toBuffer();

        // Set performance headers
        res.set({
            'Content-Type': 'image/webp',
            'Cache-Control': 'public, max-age=31536000, immutable', // Cache for 1 year
            'X-Optimized-By': 'GYD-Backend'
        });

        res.send(buffer);
    } catch (err) {
        console.error('Image processing error:', err);
        res.status(500).json({ error: 'Failed to process image' });
    }
});

/**
 * Video Streaming Service
 * Supports Byte-Range requests (HTTP 206 Partial Content)
 * This is critical for low-end devices to "seek" and start playing immediately
 * without downloading the entire file.
 */
app.get('/api/video/:filename', (req, res) => {
    const videoPath = path.join(ASSETS_DIR, req.params.filename);

    if (!fs.existsSync(videoPath)) {
        return res.status(404).send('Video not found');
    }

    const stat = fs.statSync(videoPath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunksize = (end - start) + 1;
        const file = fs.createReadStream(videoPath, { start, end });
        const head = {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunksize,
            'Content-Type': 'video/mp4',
        };
        res.writeHead(206, head);
        file.pipe(res);
    } else {
        const head = {
            'Content-Length': fileSize,
            'Content-Type': 'video/mp4',
        };
        res.writeHead(200, head);
        fs.createReadStream(videoPath).pipe(res);
    }
});

// Standard static delivery for other files
app.use('/static', express.static(path.join(__dirname, '..')));

app.get('/', (req, res) => {
    res.json({
        message: 'GYD Optimization Backend is Active',
        endpoints: {
            image: '/api/image?src=filename.png&w=400&q=80',
            video: '/api/video/filename.mp4'
        }
    });
});

app.listen(PORT, () => {
    console.log(`
🚀 GYD Backend Running!
----------------------------------
PORT: ${PORT}
Optimization: Sharp (WebP)
Streaming: Byte-Range Enabled
----------------------------------
    `);
});
