/** Which profile this window belongs to. Each window keeps its own. */
export const profileId = () => sessionStorage.getItem("alverri.profile") || "";

export function setProfileCookie(id: string) {
  document.cookie = `alverri_profile=${id}; path=/; SameSite=Strict; max-age=31536000`;
}

export function chooseProfile(id: string) {
  // things left running belong to the profile that started them
  localStorage.removeItem("alverri.focus");
  localStorage.removeItem("alverri.topicStatus");
  sessionStorage.removeItem("alverri.later");
  if (id) { sessionStorage.setItem("alverri.profile", id); setProfileCookie(id); }
  else sessionStorage.removeItem("alverri.profile");
  window.location.assign("/");
}
