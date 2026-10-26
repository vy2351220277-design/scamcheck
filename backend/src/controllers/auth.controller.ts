import { Response } from 'express';
import { RoleName } from '@prisma/client';
import { prisma } from '../config/database';
import { hashPassword, comparePassword } from '../utils/password';
import { signToken } from '../utils/jwt';
import { AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler, sendSuccess } from '../utils/helpers';

const userSelect = {
  id: true,
  email: true,
  username: true,
  fullName: true,
  createdAt: true,
  role: { select: { name: true } },
};

export const register = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { email, username, password, fullName } = req.body;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
  });
  if (existing) {
    throw new AppError(409, 'Email hoặc username đã tồn tại');
  }

  const userRole = await prisma.role.findUnique({
    where: { name: RoleName.USER },
  });
  if (!userRole) {
    throw new AppError(500, 'Hệ thống chưa được cấu hình roles');
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      username,
      passwordHash,
      fullName: fullName || null,
      roleId: userRole.id,
    },
    select: userSelect,
  });

  const token = signToken({ userId: user.id, role: user.role.name });

  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  sendSuccess(res, { user, token }, 'Đăng ký thành công', 201);
});

export const login = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, 'Email hoặc mật khẩu không đúng');
  }

  const valid = await comparePassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Email hoặc mật khẩu không đúng');
  }

  const token = signToken({ userId: user.id, role: user.role.name });

  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const { passwordHash: _, ...safeUser } = user;
  sendSuccess(res, {
    user: {
      id: safeUser.id,
      email: safeUser.email,
      username: safeUser.username,
      fullName: safeUser.fullName,
      role: safeUser.role,
    },
    token,
  });
});

export const logout = asyncHandler(async (_req: AuthRequest, res: Response) => {
  res.clearCookie('token');
  sendSuccess(res, null, 'Đăng xuất thành công');
});

export const me = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: userSelect,
  });
  sendSuccess(res, user);
});
