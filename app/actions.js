'use server';
import { db } from '@/lib/db';
import { makeAuthActions } from '@pillar/core/auth';
const a = makeAuthActions(db);
/** @param {import('@pillar/core/auth').AuthState} p @param {FormData} fd */
export async function login(p, fd) {
  return a.login(p, fd);
}
/** @param {import('@pillar/core/auth').AuthState} p @param {FormData} fd */
export async function signup(p, fd) {
  return a.signup(p, fd);
}
export async function demo() {
  return a.demo();
}
export async function logout() {
  return a.logout();
}
export async function resetDemo() {
  return a.resetDemo();
}
