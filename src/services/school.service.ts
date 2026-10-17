import bcrypt from 'bcryptjs';
import * as boardRepository from '../repositories/board.repository.js';
import * as schoolRepository from '../repositories/school.repository.js';
import { signAccessToken, toPublicUser } from './auth.service.js';
import { AppError } from '../utils/AppError.js';
import { getConstraint, isForeignKeyViolation, isUniqueViolation } from '../utils/dbErrors.js';
import type { RegisterSchoolInput, SearchSchoolsInput } from '../validators/school.validators.js';

export async function listBoards() {
  const boards = await boardRepository.listBoards();
  return boards.map((b) => ({ id: b.id, name: b.name, fullName: b.full_name }));
}

export async function registerSchool(input: RegisterSchoolInput) {
  const passwordHash = await bcrypt.hash(input.admin.password, 12);

  try {
    const { user, school } = await schoolRepository.createSchoolWithAdmin(
      { fullName: input.admin.fullName, email: input.admin.email, passwordHash },
      {
        name: input.school.name,
        udiseCode: input.school.udiseCode,
        boardId: input.school.boardId,
        schoolType: input.school.schoolType,
        address: input.school.address ?? null,
        city: input.school.city,
        district: input.school.district,
        state: input.school.state,
        classFrom: input.school.classFrom,
        classTo: input.school.classTo,
      },
    );

    return {
      user: toPublicUser(user),
      school: {
        id: school.id,
        name: school.name,
        udiseCode: school.udise_code,
        city: school.city,
        district: school.district,
        state: school.state,
        status: school.approval_status,
      },
      accessToken: signAccessToken(user),
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const constraint = getConstraint(error);
      if (constraint === 'schools_udise_code_key') {
        throw new AppError(409, 'A school with this UDISE code is already registered');
      }
      throw new AppError(409, 'An account with this email already exists');
    }
    if (isForeignKeyViolation(error)) {
      throw new AppError(400, 'The selected board does not exist');
    }
    throw error;
  }
}

export async function searchSchools(input: SearchSchoolsInput) {
  const schools = await schoolRepository.searchSchools({
    search: input.search || null,
    city: input.city || null,
    boardId: input.boardId ?? null,
  });

  return schools.map((s) => ({
    id: s.id,
    name: s.name,
    board: s.board_name,
    schoolType: s.school_type,
    city: s.city,
    district: s.district,
    state: s.state,
    classFrom: s.class_from,
    classTo: s.class_to,
  }));
}