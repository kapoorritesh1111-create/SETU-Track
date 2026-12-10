type InviteIdentity = {
  invited_at?: string | null;
  last_sign_in_at?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
};

export function isPendingInvitation(user: InviteIdentity | null | undefined): boolean {
  return !!user?.invited_at && !user.last_sign_in_at && !user.email_confirmed_at && !user.confirmed_at;
}
