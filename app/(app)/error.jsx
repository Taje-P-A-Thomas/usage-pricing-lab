'use client';
import { ErrorView } from '@pillar/core/states';
export default function Error({ error, reset }) {
  return <ErrorView error={error} reset={reset} />;
}
