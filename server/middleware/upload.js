const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { resolveUploadsDir } = require('../db');

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function hasValidImageMagicBytes(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead < 4) return false;

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
    ) {
      return true;
    }

    // GIF: GIF87a / GIF89a
    if (bytesRead >= 6) {
      const hdr = buf.subarray(0, 6).toString('ascii');
      if (hdr === 'GIF87a' || hdr === 'GIF89a') return true;
    }

    // WebP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* abaikan */ }
    }
  }
}

function collectReqFiles(req) {
  const list = [];
  if (req.file) list.push(req.file);
  if (Array.isArray(req.files)) list.push(...req.files);
  else if (req.files && typeof req.files === 'object') {
    for (const arr of Object.values(req.files)) {
      if (Array.isArray(arr)) list.push(...arr);
    }
  }
  return list;
}

function cleanupReqFiles(req) {
  for (const f of collectReqFiles(req)) {
    if (f?.path) {
      try { fs.rmSync(f.path, { force: true }); } catch { /* abaikan */ }
    }
  }
}

function safeUnlinkUpload(uploadsDir, relUrl) {
  if (typeof relUrl !== 'string') return;
  if (!relUrl.startsWith('uploads/products/') && !relUrl.startsWith('uploads/tickets/')) return;
  const subPath = relUrl.slice('uploads/'.length);
  const base = path.resolve(uploadsDir);
  const resolved = path.resolve(base, subPath);
  if (!resolved.startsWith(base + path.sep)) return;
  try { fs.rmSync(resolved, { force: true }); } catch { /* abaikan */ }
}

function verifyUploadedImages(req, res, next) {
  const files = collectReqFiles(req);
  for (const f of files) {
    if (!f?.path || !hasValidImageMagicBytes(f.path)) {
      cleanupReqFiles(req);
      return res.status(400).json({
        error: 'File gambar tidak valid atau rusak (konten harus JPG, PNG, WebP, atau GIF asli).',
      });
    }
  }
  next();
}

function createUploaders(customUploadsDir) {
  const baseDir = resolveUploadsDir(customUploadsDir);

  function makeUploader(subdir) {
    const destDir = path.join(baseDir, subdir);
    fs.mkdirSync(destDir, { recursive: true });
    const storage = multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, destDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
        cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`);
      },
    });

    return multer({
      storage,
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIMES.has(file.mimetype)) {
          return cb(new Error('Format gambar harus JPG, PNG, WebP, atau GIF (maks. 5 MB).'));
        }
        cb(null, true);
      },
    });
  }

  return {
    uploadsDir: baseDir,
    uploadProductPhotos: makeUploader('products'),
    uploadTicketProof: makeUploader('tickets'),
  };
}

module.exports = {
  createUploaders,
  hasValidImageMagicBytes,
  verifyUploadedImages,
  cleanupReqFiles,
  safeUnlinkUpload,
};
