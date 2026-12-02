import mongoose, { Schema } from 'mongoose';

export const SCAN_RESULTS = Object.freeze({
  ANEMIA: 'anemia',
  NON_ANEMIA: 'non_anemia',
  INCONCLUSIVE: 'inconclusive',
});

/**
 * Result of one anemia screening. The eye image itself is NOT stored (privacy by default);
 * only the model output needed for the user's history is kept.
 */
const scanSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    result: { type: String, enum: Object.values(SCAN_RESULTS), required: true },
    isAnemic: { type: Boolean, default: null },
    confidence: { type: Number, min: 0, max: 1, default: null },
    classConfidences: {
      anemia: { type: Number, min: 0, max: 1, default: null },
      nonAnemia: { type: Number, min: 0, max: 1, default: null },
    },
    eyeDetectionConfidence: { type: Number, min: 0, max: 1, default: null },
    models: {
      eye: { type: String },
      anemia: { type: String },
    },
  },
  { timestamps: true },
);

// Serves the only query pattern: "my scans, newest first" (+ per-user counts).
scanSchema.index({ user: 1, createdAt: -1 });

export const Scan = mongoose.models.Scan ?? mongoose.model('Scan', scanSchema);
