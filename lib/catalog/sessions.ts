/** Within a year, Spring sits before Fall, and an old-course sitting ("Fall (Old)") after its new-course twin. */
export function sessionRank(session: string) {
  const season = /spring/i.test(session) ? 0 : /fall/i.test(session) ? 2 : 4;
  return season + (/old/i.test(session) ? 1 : 0);
}

/** "Fall (Old)" → "Fall, old course", for students who don't know the admin's shorthand. */
export function sessionLabel(session: string) {
  return session.replace(/\s*\(old\)\s*$/i, ", old course");
}
