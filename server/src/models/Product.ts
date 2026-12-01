import { Schema, model } from 'mongoose';

/**
 * A product/service shown in the public catalogue (/products on the website).
 * The image is stored in MongoDB (compressed WebP, ~50–150 KB) rather than on disk, so the
 * catalogue survives redeploys on hosts with temporary disks. Products are archived, not deleted.
 */
const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 140 },
    category: { type: String, required: true, trim: true, maxlength: 120, index: true },
    shortDescription: { type: String, trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 4000 },
    features: { type: [String], default: [] },
    startingPrice: { type: Number, min: 0 }, // minor units; absent = "price on request"
    priceUnit: { type: String, trim: true, maxlength: 60 }, // e.g. "per sq ft", "per 500 cards"
    leadTime: { type: String, trim: true, maxlength: 80 }, // e.g. "2–3 working days"
    active: { type: Boolean, default: true, index: true },
    featured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    image: {
      type: new Schema({ data: Buffer, contentType: String, width: Number, height: Number }, { _id: false }),
      select: false,
    },
    imageUpdatedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
productSchema.index({ active: 1, sortOrder: 1, name: 1 });
export const Product = model('Product', productSchema);
