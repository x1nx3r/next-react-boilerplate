export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: {
    id: string;
    name: string;
    label: string;
  } | null;
  permissions: string[];
  photoUrl?: string | null;
};

export type SessionUserWithProfile = SessionUser & {
  emailVerified: boolean;
  image: string | null;
  status: string;
  accountType: string;
  phoneNumber: string | null;
  jobTitle: string | null;
  twoFactorEnabled: boolean;
};
