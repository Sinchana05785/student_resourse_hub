const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: true,
    },
    action: {
      type: String,
      enum: ['view', 'download'],
      required: true,
    },
    lastAccessedAt: {
      type: Date,
      default: Date.now,
    },
    accessCount: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { timestamps: true }
);

activityLogSchema.index({ user: 1, resource: 1, action: 1 }, { unique: true });
activityLogSchema.index({ user: 1, action: 1, lastAccessedAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
