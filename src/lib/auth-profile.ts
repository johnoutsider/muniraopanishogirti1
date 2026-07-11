import { User } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AppUser, Role } from "@/lib/types";

export async function ensureUserProfile(
  user: User,
  profile: {
    displayName?: string;
    role?: Role;
  } = {},
) {
  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  if (userSnap.exists()) {
    return userSnap.data() as AppUser;
  }

  const role = profile.role ?? "student";
  const displayName =
    profile.displayName?.trim() ||
    user.displayName ||
    user.email?.split("@")[0] ||
    "User";

  const appUser: AppUser = {
    uid: user.uid,
    email: user.email ?? "",
    displayName,
    role,
    badges: [],
    createdAt: Date.now(),
  };

  await setDoc(userRef, appUser);
  return appUser;
}
