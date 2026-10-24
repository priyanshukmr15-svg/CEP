import { z } from 'zod';

export const facilityCategories = [
  'playground',
  'library',
  'computer_lab',
  'science_lab',
  'drinking_water',
  'toilets',
  'internet_wifi',
  'smart_classrooms',
  'ramps_accessibility',
  'cwsn_toilets',
  'sports_equipment',
  'safety_infrastructure',
] as const;

export const saveFacilitySchema = z.object({
  category: z.enum(facilityCategories),
  status: z.enum(['available', 'not_available', 'under_repair']),
  description: z.string().trim().max(500).optional(),
  isPublic: z.boolean().default(true),
});

const customFacilityFields = {
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullable(),
  status: z.enum(['available', 'not_available', 'under_repair']),
  isPublic: z.boolean(),
};

export const createCustomFacilitySchema = z.object({
  ...customFacilityFields,
  description: customFacilityFields.description.optional(),
  isPublic: customFacilityFields.isPublic.default(true),
});

export const updateCustomFacilitySchema = z.object({
  name: customFacilityFields.name.optional(),
  description: customFacilityFields.description.optional(),
  status: customFacilityFields.status.optional(),
  isPublic: customFacilityFields.isPublic.optional(),
}).refine((input) => Object.keys(input).length > 0, 'Provide at least one field to update');

export const facilityIdSchema = z.uuid();

export type SaveFacilityInput = z.infer<typeof saveFacilitySchema>;
export type CreateCustomFacilityInput = z.infer<typeof createCustomFacilitySchema>;
export type UpdateCustomFacilityInput = z.infer<typeof updateCustomFacilitySchema>;