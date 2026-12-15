import { authRequest } from "./auth-api";

// The user picks one question (by id) and answers only that one.

export async function getSecurityQuestions({ signal } = {}) {
  const data = await authRequest("/security-questions", { signal });
  if (!Array.isArray(data?.questions)) throw new Error("The server returned an invalid response.");
  return data.questions;
}

export function saveSecurityQuestion({ password, questionId, answer }, { signal } = {}) {
  return authRequest("/security-questions", { method: "PUT", body: { password, questionId, answer }, signal });
}

export async function recoverWithSecurityQuestion({ email, questionId, answer }, { signal } = {}) {
  const data = await authRequest("/recover-with-security-questions", { body: { email, questionId, answer }, signal });
  if (typeof data?.resetToken !== "string") throw new Error("The server returned an invalid response.");
  return data.resetToken;
}
