type UserIdentity = {
  name?: string | null;
  email: string;
};

export function displayNameForUser(user: UserIdentity) {
  return user.name?.trim() || user.email;
}

export function initialsForUser(user: UserIdentity) {
  const parts = displayNameForUser(user)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
}
