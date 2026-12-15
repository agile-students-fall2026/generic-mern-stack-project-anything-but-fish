"use strict";

// Each user picks one of these. Recovery always offers all three, so it never reveals which one an account uses.
const securityQuestions = Object.freeze([
  Object.freeze({ id: "first-teacher", text: "What was the name of your first teacher?" }),
  Object.freeze({ id: "childhood-best-friend", text: "What was the name of your childhood best friend?" }),
  Object.freeze({ id: "first-pet", text: "What was the name of your first pet?" }),
]);

const securityQuestionIds = securityQuestions.map(({ id }) => id);

// "  Mrs.   O'Neil " and "mrs. o'neil" must match, so answers are compared in one canonical form.
function normalizeAnswer(answer) {
  return answer.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

module.exports = { securityQuestions, securityQuestionIds, normalizeAnswer };
