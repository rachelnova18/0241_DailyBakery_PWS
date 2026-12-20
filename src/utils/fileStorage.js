const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');
const ALLOWED_FOLDERS = ['products', 'payments'];

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const getSafeExtension = (file) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    return ext === '.jpeg' ? '.jpg' : ext;
  }
  return MIME_TO_EXT[file.mimetype] || '.jpg';
};

const saveLocalImage = async (file, folder = 'products') => {
  if (!ALLOWED_FOLDERS.includes(folder)) {
    throw new Error('Folder penyimpanan tidak valid');
  }

  const targetDir = path.join(UPLOAD_ROOT, folder);
  await fs.promises.mkdir(targetDir, { recursive: true });

  const ext = getSafeExtension(file);
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(targetDir, fileName);

  await fs.promises.writeFile(fullPath, file.buffer);
  return `/uploads/${folder}/${fileName}`;
};

const deleteLocalImage = async (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/')) {
    return;
  }

  const relativePath = fileUrl.replace(/^\/uploads\//, '');
  const fullPath = path.resolve(UPLOAD_ROOT, relativePath);

  if (!fullPath.startsWith(UPLOAD_ROOT + path.sep)) {
    return;
  }

  try {
    await fs.promises.unlink(fullPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Gagal menghapus file lama:', err.message);
    }
  }
};

module.exports = {
  saveLocalImage,
  deleteLocalImage,
};