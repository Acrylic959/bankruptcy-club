// 轻量会话：bcryptjs 哈希 + cookie session（Session 表），不接第三方 OAuth

import { cookies } from "next/headers";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { Player } from "@prisma/client";

export const SESSION_COOKIE = "dcfy_session";
const SESSION_TTL = Number(process.env.SESSION_TTL ?? 604800) * 1000; // 默认 7 天

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** 创建会话并写入 cookie */
export async function createSession(playerId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL);
  await db.session.create({ data: { id: token, playerId, expiresAt } });
  const store = cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** 读取当前登录玩家，未登录返回 null */
export async function getSessionPlayer(): Promise<Player | null> {
  const store = cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: token },
    include: { player: true },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: token } }).catch(() => {});
    return null;
  }
  return session.player;
}

/** 注销会话 */
export async function destroySession(): Promise<void> {
  const store = cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.delete({ where: { id: token } }).catch(() => {});
    store.delete(SESSION_COOKIE);
  }
}
