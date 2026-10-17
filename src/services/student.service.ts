import * as studentRepository from '../repositories/student.repository.js';
import { AppError } from '../utils/AppError.js';
import { isUniqueViolation } from '../utils/dbErrors.js';
import type { CreateStudentProfileInput } from '../validators/profile.validators.js';

export async function createProfile(userId: string, input: CreateStudentProfileInput) {
  try {
    const profile = await studentRepository.createProfile({
      userId,
      schoolId: input.schoolId,
      classLevel: input.classLevel,
      academicYear: input.academicYear,
    });

    if (!profile) {
      throw new AppError(400, 'School not found, or it does not offer this class');
    }

    return {
      schoolId: profile.school_id,
      classLevel: profile.class_level,
      academicYear: profile.academic_year,
      status: profile.approval_status,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, 'You already have a student profile');
    }
    throw error;
  }
}

export async function getMyProfile(userId: string) {
  const profile = await studentRepository.findProfileByUserId(userId);
  if (!profile) throw new AppError(404, 'You have not created a student profile yet');

  return {
    school: profile.school_name,
    classLevel: profile.class_level,
    academicYear: profile.academic_year,
    status: profile.approval_status,
    rejectionReason: profile.rejection_reason,
  };
}