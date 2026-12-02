export interface AuthenticatedActor {
  userId: string;
  profileId: string;
  role: { id: string; name: string };
  permissions: string[];
}
