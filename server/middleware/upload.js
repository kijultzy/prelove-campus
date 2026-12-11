const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { ROOT_DIR } = require('../db');

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function createUploader(subdir) {
  const destDir = path.join(ROOT_DIR, 'uploads', subdir);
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

const uploadProductPhotos = createUploader('products');
const uploadTicketProof = createUploader('tickets');

module.exports = { uploadProductPhotos, uploadTicketProof };
