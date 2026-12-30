'use server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { makeAuthActions } from '@pillar/core/auth';
import { makeAccountActions } from '@pillar/core/account';
import { makeAdminActions } from '@pillar/core/admin';
/** @typedef {import('@pillar/core/auth').AuthState} AuthState */
const a = makeAuthActions(db);
const account = makeAccountActions(db);
const admin = makeAdminActions(db);
/** @param {AuthState} p @param {FormData} fd */
export async function login(p, fd) {
  return a.login(p, fd);
}
/** @param {AuthState} p @param {FormData} fd */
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
/** @param {AuthState} p @param {FormData} fd */
export async function rename(p, fd) {
  const r = await account.rename(p, fd);
  revalidatePath('/', 'layout');
  return r;
}
/** @param {AuthState} p */
export async function signOutOthers(p) {
  const r = await account.signOutOthers(p);
  revalidatePath('/account');
  return r;
}
/** @param {AuthState} p @param {FormData} fd */
export async function deleteAccount(p, fd) {
  return account.deleteAccount(p, fd);
}
/** @param {AuthState} p @param {FormData} fd */
export async function setRole(p, fd) {
  const r = await admin.setRole(p, fd);
  revalidatePath('/admin');
  return r;
}
