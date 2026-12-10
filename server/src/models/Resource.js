const mongoose = require('mongoose');

const RESOURCE_TYPES = ['pdf_notes', 'ppt', 'handwritten_notes', 'pyq', 'link'];

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    resourceType: {
      type: String,
      enum: RESOURCE_TYPES,
      required: true,
    },
    filePath: {
      type: String,
      default: '',
    },
    originalFileName: {
      type: String,
      default: '',
    },
    mimeType: {
      type: String,
      default: '',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    externalUrl: {
      type: String,
      trim: true,
      default: '',
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    upvotesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    downloadsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFlagged: {
      type: Boolean,
      default: false,
    },
    flagReason: {
      type: String,
      trim: true,
      default: '',
    },
    flaggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: ['approved', 'removed'],
      default: 'approved',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

resourceSchema.index({ title: 'text', description: 'text', subject: 'text' });
resourceSchema.index({ subject: 1, resourceType: 1, status: 1 });
resourceSchema.index({ upvotesCount: -1, createdAt: -1 });

module.exports = mongoose.model('Resource', resourceSchema);
module.exports.RESOURCE_TYPES = RESOURCE_TYPES;
