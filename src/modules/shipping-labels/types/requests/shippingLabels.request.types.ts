import type { z } from 'zod';
import type { createShippingLabelSchema } from '../../schemas/shippingLabels.schema.js';

export type CreateShippingLabelRequest = z.infer<typeof createShippingLabelSchema>;
