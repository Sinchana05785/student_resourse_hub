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
    department: {
      type: String,
      trim: true,
      default: 'CSE',
      maxlength: 60,
    },
    semester: {
      type: String,
      trim: true,
      default: 'Semester 1',
      maxlength: 30,
    },
    unit: {
      type: String,
      trim: true,
      default: '',
      maxlength: 50,
    },
    isImportantExamMaterial: {
      type: Boolean,
      default: false,
    },
    examYear: {
      type: String,
      trim: true,
      default: '',
      maxlength: 10,
    },
    examType: {
      type: String,
      enum: ['', 'Mid-Sem', 'End-Sem', 'Quiz', 'Model Paper'],
      default: '',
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
    fileHash: {
      type: String,
      default: '',
      index: true,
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
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commentsCount: {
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
      enum: ['pending', 'approved', 'rejected', 'removed'],
      default: 'approved',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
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
resourceSchema.index({ subject: 1, department: 1, semester: 1, resourceType: 1, status: 1 });
resourceSchema.index({ upvotesCount: -1, averageRating: -1, downloadsCount: -1, createdAt: -1 });

module.exports = mongoose.model('Resource', resourceSchema);
module.exports.RESOURCE_TYPES = RESOURCE_TYPES;
