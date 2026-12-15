import { authRequest } from "./auth-api";

// Answers are sent as [{ questionId, answer }], one entry per question.

export async function getSecurityQuestions({ signal } = {}) {
  const data = await authRequest("/security-questions", { signal });
  if (!Array.isArray(data?.questions)) throw new Error("The server returned an invalid response.");
  return data.questions;
}

export function saveSecurityQuestions({ password, answers }, { signal } = {}) {
  return authRequest("/security-questions", { method: "PUT", body: { password, answers }, signal });
}

export async function recoverWithSecurityQuestions({ email, answers }, { signal } = {}) {
  const data = await authRequest("/recover-with-security-questions", { body: { email, answers }, signal });
  if (typeof data?.resetToken !== "string") throw new Error("The server returned an invalid response.");
  return data.resetToken;
}
