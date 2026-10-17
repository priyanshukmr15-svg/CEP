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

export type SaveFacilityInput = z.infer<typeof saveFacilitySchema>;