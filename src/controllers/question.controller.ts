import type { Request, Response } from 'express';
import { idParamSchema } from '../validators/profile.validators.js';
import {
  answerBoardQuestionSchema,
  boardQuestionStatusQuerySchema,
  createBoardQuestionSchema,
} from '../validators/question.validators.js';
import * as questionService from '../services/question.service.js';
import { requireUser } from '../utils/requireUser.js';

export async function createQuestion(req: Request, res: Response) {
  const user = requireUser(req);
  const input = createBoardQuestionSchema.parse(req.body);
  const question = await questionService.createQuestion(user.id, input);
  res.status(201).json({ status: 'success', data: { question } });
}

export async function listBoardQuestions(req: Request, res: Response) {
  const user = requireUser(req);
  const { status } = boardQuestionStatusQuerySchema.parse(req.query);
  const questions = await questionService.listForBoard(user.id, status);
  res.json({ status: 'success', data: { questions } });
}

export async function listSchoolQuestions(req: Request, res: Response) {
  const user = requireUser(req);
  const questions = await questionService.listForSchool(user.id);
  res.json({ status: 'success', data: { questions } });
}

export async function answerQuestion(req: Request, res: Response) {
  const user = requireUser(req);
  const { id } = idParamSchema.parse(req.params);
  const { answer } = answerBoardQuestionSchema.parse(req.body);
  const question = await questionService.answerQuestion(user.id, id, answer);
  res.json({ status: 'success', data: { question } });
}

