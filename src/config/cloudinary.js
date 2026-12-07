const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const path = require('path');
const { randomUUID } = require('crypto');
const { pipeline } = require('stream');
const logger = require('../utils/logger');

const REQUIRED_CLOUDINARY_ENV = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET'
];

const PLACEHOLDER_VALUES = new Set([
  'change_me',
  'disabled',
  'your_cloud_name',
  'your_api_key',
  'your_api_secret'
]);

const isUsableEnvValue = (value) => {
  if (!value || typeof value !== 'string') return false;
  return !PLACEHOLDER_VALUES.has(value.trim().toLowerCase());
};

const getMissingCloudinaryConfig = () => (
  REQUIRED_CLOUDINARY_ENV.filter((key) => !isUsableEnvValue(process.env[key]))
);

const isCloudinaryConfigured = () => getMissingCloudinaryConfig().length === 0;

const cloudinaryUnavailableMessage = 'Cloudinary upload is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in the deployment environment.';
const maxUploadBytes = Number(process.env.UPLOAD_MAX_BYTES || 25 * 1024 * 1024);
const cloudinaryTimeoutMs = Number(process.env.CLOUDINARY_TIMEOUT_MS || 60000);

const allowedUploads = {
  image: {
    mimeTypes: new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
    extensions: new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])
  },
  document: {
    mimeTypes: new Set([
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]),
    extensions: new Set(['.pdf', '.doc', '.docx'])
  }
};

const expectedUploadKind = (file) => {
  if (file.fieldname === 'image') return 'image';
  if (file.fieldname === 'document') return 'document';
  return null;
};

const isAllowedUpload = (file) => {
  const kind = expectedUploadKind(file);
  if (!kind) return false;

  const rules = allowedUploads[kind];
  const extension = path.extname(file.originalname || '').toLowerCase();
  return rules.mimeTypes.has(file.mimetype) && rules.extensions.has(extension);
};

const imageSignatures = {
  'image/jpeg': (header) => header.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  'image/png': (header) => header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/gif': (header) => ['GIF87a', 'GIF89a'].includes(header.toString('ascii', 0, 6)),
  'image/webp': (header) => header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP',
};

const validateImageStorage = (storage) => ({
  _handleFile(req, file, callback) {
    if (file.fieldname !== 'image') return storage._handleFile(req, file, callback);
    const { stream } = file;
    const reject = () => callback(new Error('Image contents do not match the declared file type'));
    const onEnd = () => {
      stream.removeListener('readable', inspect);
      reject();
    };
    const inspect = () => {
      const header = stream.read(12);
      if (!header) return;
      stream.removeListener('readable', inspect);
      stream.removeListener('end', onEnd);
      if (header.length < 12 || !imageSignatures[file.mimetype]?.(header)) return reject();
      stream.unshift(header);
      return storage._handleFile(req, file, callback);
    };
    stream.on('readable', inspect);
    stream.once('end', onEnd);
  },
  _removeFile: storage._removeFile.bind(storage),
});

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  timeout: cloudinaryTimeoutMs
});

const cloudinaryStorage = (optionsFor) => ({
  _handleFile(req, file, callback) {
    const options = optionsFor(file);
    let settled = false;
    let destination;
    const cancelOversizedUpload = () => destination?.destroy(new multer.MulterError('LIMIT_FILE_SIZE', file.fieldname));
    const done = (error, result) => {
      if (settled) return;
      settled = true;
      file.stream.removeListener('limit', cancelOversizedUpload);
      if (error instanceof multer.MulterError) return callback(error);
      if (error || !result?.secure_url || !result?.public_id) {
        return callback(Object.assign(new Error('Upload provider failed', { cause: error }), { code: 'UPLOAD_PROVIDER_FAILED' }));
      }
      return callback(null, {
        path: result.secure_url,
        filename: result.public_id,
        size: result.bytes,
        resourceType: options.resource_type,
      });
    };
    try {
      destination = cloudinary.uploader.upload_stream(options, done);
      if (!settled) file.stream.once('limit', cancelOversizedUpload);
      pipeline(file.stream, destination, (error) => {
        if (error) done(error);
      });
    } catch (error) {
      done(error);
    }
  },
  _removeFile(req, file, callback) {
    cloudinary.uploader.destroy(file.filename, { resource_type: file.resourceType })
      .then(() => callback(null), callback);
  },
});

const storage = cloudinaryStorage((file) => {
    const isDocument = file.fieldname === 'document';
    return {
      folder: isDocument ? 'harglim/manuscripts' : 'harglim/images',
      resource_type: isDocument ? 'raw' : 'image',
      ...(!isDocument && { allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }),
      public_id: randomUUID() + (isDocument ? path.extname(file.originalname).toLowerCase() : ''),
    };
});

const upload = multer({
  storage: validateImageStorage(storage),
  limits: {
    fileSize: maxUploadBytes,
    files: 1
  },
  fileFilter: (req, file, callback) => {
    if (!isAllowedUpload(file)) {
      return callback(new Error('Invalid file type for upload'));
    }
    return callback(null, true);
  }
});

const spotlightStorage = cloudinaryStorage(() => ({
  folder: 'harglim/spotlights',
  resource_type: 'image',
  allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  public_id: randomUUID(),
  transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
}));

const spotlightUpload = multer({
  storage: validateImageStorage(spotlightStorage),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname || '').toLowerCase();
    const allowedMime = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const allowedExtension = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (file.fieldname !== 'image' || !allowedMime.has(file.mimetype) || !allowedExtension.has(extension)) {
      return callback(new Error('Spotlight image must be a JPG, PNG, or WebP file'));
    }
    return callback(null, true);
  },
});

const logUploadStart = (req, res, next) => {
  req.uploadStartedAt = Date.now();
  logger.info('upload.started', {
    requestId: req.id,
    path: req.path,
    userId: req.user && req.user._id ? String(req.user._id) : undefined,
    contentLength: req.headers['content-length'],
    timeoutMs: cloudinaryTimeoutMs
  });
  next();
};

const requireCloudinaryConfig = (req, res, next) => {
  const missingConfig = getMissingCloudinaryConfig();

  if (missingConfig.length > 0) {
    logger.warn('upload.cloudinary_not_configured', {
      requestId: req.id,
      path: req.path,
      missing: missingConfig
    });
    return res.status(503).json({
      success: false,
      error: 'UPLOAD_PROVIDER_NOT_CONFIGURED',
      message: cloudinaryUnavailableMessage,
      missing: missingConfig
    });
  }

  return next();
};

const handleUploadError = (error, req, res, next) => {
  if (!error) return next();

  const errorMessage = error.message || 'Upload failed';
  const providerFailure = error.code === 'UPLOAD_PROVIDER_FAILED';
  const diagnostics = providerFailure ? String(error.cause?.message || '') : errorMessage;
  const cloudinaryConfigFailure = /cloudinary|cloud_name|api_key|api_secret|disabled/i.test(diagnostics);
  const fileTooLarge = error.code === 'LIMIT_FILE_SIZE';
  const tooManyFiles = error.code === 'LIMIT_FILE_COUNT';
  const timedOut = /timeout|timed out|etimedout/i.test(diagnostics);
  const durationMs = req.uploadStartedAt ? Date.now() - req.uploadStartedAt : undefined;

  logger.warn('upload.failed', {
    requestId: req.id,
    path: req.path,
    message: errorMessage,
    code: error.code,
    durationMs
  });

  if (cloudinaryConfigFailure) {
    return res.status(503).json({
      success: false,
      error: 'UPLOAD_PROVIDER_NOT_CONFIGURED',
      message: cloudinaryUnavailableMessage
    });
  }

  if (timedOut) {
    return res.status(504).json({
      success: false,
      error: 'UPLOAD_TIMEOUT',
      message: 'Upload timed out. Please retry with a smaller file or try again shortly.'
    });
  }

  if (providerFailure) {
    return res.status(502).json({ success: false, message: 'Upload provider failed. Please try again.' });
  }

  return res.status(fileTooLarge ? 413 : 400).json({
    success: false,
    error: fileTooLarge ? 'UPLOAD_TOO_LARGE' : tooManyFiles ? 'UPLOAD_TOO_MANY_FILES' : 'UPLOAD_INVALID',
    message: fileTooLarge ? 'Uploaded file is too large' : tooManyFiles ? 'Too many files' : errorMessage
  });
};

module.exports = {
  cloudinary,
  upload,
  spotlightUpload,
  logUploadStart,
  isCloudinaryConfigured,
  getMissingCloudinaryConfig,
  requireCloudinaryConfig,
  handleUploadError,
  isAllowedUpload
};
