import { Schema, model, models, type Model, Types } from "mongoose";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  type OrderStatus,
  type PaymentStatus,
} from "../../constants/domain";
import { BANGLADESH_DISTRICTS, type District } from "../../constants/districts";

export type OrderDoc = {
  batchId: Types.ObjectId;
  batchTitle: string;
  cropName: string;
  image: string;
  harvestDate: Date;
  operatorEmail: string;
  farmName: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  deliveryAddress: string;
  deliveryDistrict: District;
  quantityKg: number;
  pricePerKg: number;
  deliveryCharge: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  tranId: string;
  createdAt?: Date;
  updatedAt?: Date;
};

const orderSchema = new Schema<OrderDoc>(
  {
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    batchTitle: { type: String, required: true, trim: true },
    cropName: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    harvestDate: { type: Date, required: true },
    operatorEmail: { type: String, required: true, trim: true, lowercase: true },
    farmName: { type: String, required: true, trim: true },
    buyerName: { type: String, required: true, trim: true },
    buyerEmail: { type: String, required: true, trim: true, lowercase: true },
    buyerPhone: { type: String, required: true, trim: true },
    deliveryAddress: { type: String, required: true, trim: true },
    deliveryDistrict: { type: String, required: true, enum: BANGLADESH_DISTRICTS },
    quantityKg: { type: Number, required: true, min: 1 },
    pricePerKg: { type: Number, required: true, min: 0 },
    deliveryCharge: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: { type: String, required: true, enum: ORDER_STATUSES, default: "pending" },
    paymentStatus: { type: String, required: true, enum: PAYMENT_STATUSES, default: "unpaid" },
    tranId: { type: String, required: true, unique: true, trim: true },
  },
  {
    collection: "orders",
    timestamps: true,
  },
);

orderSchema.index({ buyerEmail: 1, createdAt: -1 });
orderSchema.index({ batchId: 1, createdAt: -1 });
orderSchema.index({ operatorEmail: 1, createdAt: -1 });
orderSchema.index({ status: 1 });
orderSchema.index({ paymentStatus: 1 });

export const OrderModel: Model<OrderDoc> =
  (models.Order as Model<OrderDoc> | undefined) || model<OrderDoc>("Order", orderSchema);
