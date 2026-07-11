export function getFirebaseAuthErrorMessage(error: unknown, action: "login" | "register") {
  const fallback = action === "login" ? "Failed to login" : "Failed to register";

  if (!error || typeof error !== "object") {
    return fallback;
  }

  const code = "code" in error ? String(error.code) : "";

  switch (code) {
    case "auth/operation-not-allowed":
      return "Email/password sign-in is disabled for this Firebase project. Enable it in Firebase Console > Authentication > Sign-in method > Email/Password.";
    case "auth/email-already-in-use":
      return "An account already exists with this email address.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Email or password is incorrect.";
    default:
      return "message" in error && typeof error.message === "string"
        ? error.message
        : fallback;
  }
}
