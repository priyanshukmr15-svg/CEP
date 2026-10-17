import * as termRepository from '../repositories/term.repository.js';
import type { TermRow } from '../repositories/term.repository.js';
import { AppError } from '../utils/AppError.js';
import { isUniqueViolation } from '../utils/dbErrors.js';
import type { CreateTermInput } from '../validators/term.validators.js';

function toTerm(t: TermRow) {
  return {
    id: t.id,
    name: t.name,
    academicYear: t.academic_year,
    termNumber: t.term_number,
    startDate: t.start_date,
    endDate: t.end_date,
    isActive: t.is_active,
  };
}

export async function listTerms() {
  const terms = await termRepository.listTerms();
  return terms.map(toTerm);
}

export async function createTerm(input: CreateTermInput) {
  try {
    const term = await termRepository.createTerm({
      name: `Term ${input.termNumber} ${input.academicYear}`,
      academicYear: input.academicYear,
      termNumber: input.termNumber,
      startDate: input.startDate,
      endDate: input.endDate,
    });
    return toTerm(term);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError(409, 'That term already exists');
    throw error;
  }
}

export async function activateTerm(id: string) {
  const ok = await termRepository.activateTerm(id);
  if (!ok) throw new AppError(404, 'Term not found');
  return { id, isActive: true };
}