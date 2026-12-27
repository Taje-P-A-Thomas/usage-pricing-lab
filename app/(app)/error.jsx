'use client';
import { ErrorView } from '@pillar/core/states';
/** @param {{ error: Error & { digest?: string }, reset: () => void }} props */
export default function Error({ error, reset }) {
  return <ErrorView error={error} reset={reset} />;
}
