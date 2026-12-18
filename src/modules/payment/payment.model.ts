import { Schema, model, models, type Model, Types } from "mongoose";
import {
  GATEWAY_PAYMENT_STATUSES,
  type GatewayPaymentStatus,
} from "../../constants/domain";

export type PaymentDoc = {
  orderId: Types.ObjectId;
  batchId: Types.ObjectId;
  tranId: string;
  valId?: string;
  amount: number;
  currency: string;
  status: GatewayPaymentStatus;
  cardType?: string;
  buyerEmail: string;
  operatorEmail: string;
  cropName: string;
  createdAt?: Date;
  updatedAt?: Date;
};

const paymentSchema = new Schema<PaymentDoc>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    tranId: { type: String, required: true, trim: true },
    valId: { type: String, trim: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: "BDT" },
    status: { type: String, required: true, enum: GATEWAY_PAYMENT_STATUSES },
    cardType: { type: String, trim: true },
    buyerEmail: { type: String, required: true, trim: true, lowercase: true },
    operatorEmail: { type: String, required: true, trim: true, lowercase: true },
    cropName: { type: String, required: true, trim: true },
  },
  {
    collection: "payments",
    timestamps: true,
  },
);

paymentSchema.index({ tranId: 1 });
// A transaction attempt is recorded once per result; a FAILED retry can later become VALID.
paymentSchema.index({ tranId: 1, status: 1 }, { unique: true });
paymentSchema.index({ orderId: 1 });
paymentSchema.index({ buyerEmail: 1, createdAt: -1 });
paymentSchema.index({ operatorEmail: 1, status: 1 });
paymentSchema.index({ status: 1, createdAt: -1 });

export const PaymentModel: Model<PaymentDoc> =
  (models.Payment as Model<PaymentDoc> | undefined) || model<PaymentDoc>("Payment", paymentSchema);
