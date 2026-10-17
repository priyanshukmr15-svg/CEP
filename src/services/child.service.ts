import * as childRepository from '../repositories/child.repository.js';
import { AppError } from '../utils/AppError.js';
import type { CreateChildInput } from '../validators/profile.validators.js';

export async function createChild(parentId: string, input: CreateChildInput) {
  const child = await childRepository.createChild({
    parentId,
    fullName: input.fullName,
    relationship: input.relationship,
    schoolId: input.schoolId,
    classLevel: input.classLevel,
    academicYear: input.academicYear,
  });

  if (!child) {
    throw new AppError(400, 'School not found, or it does not offer this class');
  }

  return {
    id: child.id,
    fullName: child.full_name,
    relationship: child.relationship,
    classLevel: child.class_level,
    academicYear: child.academic_year,
    status: child.approval_status,
  };
}

export async function listChildren(parentId: string) {
  const children = await childRepository.listByParent(parentId);
  return children.map((c) => ({
    id: c.id,
    fullName: c.full_name,
    relationship: c.relationship,
    classLevel: c.class_level,
    academicYear: c.academic_year,
    school: c.school_name,
    status: c.approval_status,
    rejectionReason: c.rejection_reason,
  }));
}