import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { EvaluationWorkspace } from "./EvaluationWorkspace";
import "./evaluation.css";
import { Users, Shield, Loader2, LogOut, RefreshCw, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";

const SUPER_ADMIN_EMAIL = "sudiphayu@gmail.com";

type AccessStatus = "checking" | "unauthenticated" | "pending" | "approved" | "superadmin";

interface PendingUser {
  id: string;
  user_id: string;
  email: string;
  full_name: string | null;
  office_name: string | null;
  is_approved: boolean;
  requested_at: string;
  approved_at: string | null;
}

export default function EvaluationApp() {
  const [accessStatus, setAccessStatus] = useState<AccessStatus>("checking");
  const [user, setUser] = useState<{ id: string; email: string; user_metadata?: { full_name?: string; office_name?: string } } | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [isLogin, setIsLogin] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [formData, setFormData] = useState({ email: "", password: "", fullName: "", officeName: "" });
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [pendingUsers, setPendingUsers] = useState<PendingUser[]>([]);
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    document.title = "Bid & Technical Evaluation System | Sudip Hayu";

    const checkAccess = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();

        if (!session?.user) {
          setAccessStatus("unauthenticated");
          return;
        }

        const currentUser = {
          id: session.user.id,
          email: session.user.email?.toLowerCase() || "",
          user_metadata: session.user.user_metadata,
        };
        setUser(currentUser);

        // Super Admin gets immediate access
        if (currentUser.email === SUPER_ADMIN_EMAIL) {
          setAccessStatus("superadmin");
          await fetchPendingCount();
          return;
        }

        // Check evaluation_access table for other users
        const { data: access, error } = await supabase
          .from("evaluation_access")
          .select("*")
          .eq("user_id", currentUser.id)
          .maybeSingle();

        if (error) {
          console.error("Error checking evaluation access:", error);
          setAccessStatus("unauthenticated");
          return;
        }

        if (!access) {
          // No record exists - create pending request
          const { error: insertError } = await supabase
            .from("evaluation_access")
            .insert({
              user_id: currentUser.id,
              email: currentUser.email,
              full_name: currentUser.user_metadata?.full_name || "",
              office_name: currentUser.user_metadata?.office_name || "",
              is_approved: false,
            });

          if (insertError) {
            console.error("Error creating access request:", insertError);
            setAccessStatus("unauthenticated");
            return;
          }

          setAccessStatus("pending");
          return;
        }

        if (access.is_approved) {
          setAccessStatus("approved");
        } else {
          setAccessStatus("pending");
        }
      } catch (error) {
        console.error("Access check failed:", error);
        setAccessStatus("unauthenticated");
      }
    };

    checkAuthState();

    checkAccess();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        // Re-check access on sign in
        checkAccess();
      } else if (event === "SIGNED_OUT") {
        setAccessStatus("unauthenticated");
        setUser(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const checkAuthState = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      setUser({
        id: session.user.id,
        email: session.user.email?.toLowerCase() || "",
        user_metadata: session.user.user_metadata,
      });
    }
  };

  const fetchPendingCount = async () => {
    const { count } = await supabase
      .from("evaluation_access")
      .select("*", { count: "exact", head: true })
      .eq("is_approved", false);
    setPendingCount(count || 0);
  };

  const fetchPendingUsers = async () => {
    setLoadingApprovals(true);
    const { data, error } = await supabase
      .from("evaluation_access")
      .select("*")
      .order("requested_at", { ascending: false });

    if (error) {
      console.error("Error fetching pending users:", error);
      toast.error("Failed to load user approvals");
    } else {
      setPendingUsers(data || []);
      setPendingCount(data?.filter(u => !u.is_approved).length || 0);
    }
    setLoadingApprovals(false);
  };

  const handleApprove = async (userId: string) => {
    const { error } = await supabase
      .from("evaluation_access")
      .update({ is_approved: true, approved_at: new Date().toISOString() })
      .eq("user_id", userId);

    if (error) {
      toast.error("Failed to approve user");
    } else {
      toast.success("User approved");
      fetchPendingUsers();
    }
  };

  const handleRevoke = async (userId: string) => {
    const { error } = await supabase
      .from("evaluation_access")
      .update({ is_approved: false, approved_at: null })
      .eq("user_id", userId);

    if (error) {
      toast.error("Failed to revoke access");
    } else {
      toast.success("Access revoked");
      fetchPendingUsers();
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    const { error } = await supabase.auth.signInWithPassword({
      email: formData.email,
      password: formData.password,
    });

    if (error) {
      setAuthError(error.message);
    } else {
      setAuthError("");
      setShowAuth(false);
    }
    setAuthLoading(false);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    const redirectTo = new URL("/evaluation", window.location.origin).href;

    const { error } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        data: {
          full_name: formData.fullName,
          office_name: formData.officeName,
        },
        emailRedirectTo: redirectTo,
      },
    });

    if (error) {
      setAuthError(error.message);
    } else {
      setAuthError("Account created! Please check your email to confirm, then sign in.");
      setIsLogin(true);
    }
    setAuthLoading(false);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setAccessStatus("unauthenticated");
    setUser(null);
  };

  const handleRefreshStatus = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      // Force re-check
      const { data: access } = await supabase
        .from("evaluation_access")
        .select("is_approved")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (access?.is_approved) {
        setAccessStatus("approved");
      }
    }
  };

  // Render auth screen
  if (accessStatus === "unauthenticated") {
    return (
      <div className="min-h-screen bg-[#f3f7f8] flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 rounded-xl bg-teal-500/20 p-3 text-teal-600">
              <Shield className="size-8" />
            </div>
            <CardTitle className="text-xl">Bid &amp; Technical Evaluation System</CardTitle>
            <CardDescription>
              Public Procurement Act, 2063 · Second Amendment, 2083 · Section 25(5a)/(5b)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {authError && (
              <Alert className="mb-4" variant="destructive">
                <AlertDescription className="text-sm">{authError}</AlertDescription>
              </Alert>
            )}

            {isLogin ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@office.gov.np"
                    value={formData.email}
                    onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                    required
                    disabled={authLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                    required
                    disabled={authLoading}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={authLoading}>
                  {authLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Sign In
                </Button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    placeholder="Your full name"
                    value={formData.fullName}
                    onChange={(e) => setFormData((prev) => ({ ...prev, fullName: e.target.value }))}
                    required
                    disabled={authLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="officeName">Office Name</Label>
                  <Input
                    id="officeName"
                    placeholder="e.g., Golanjor Rural Municipality"
                    value={formData.officeName}
                    onChange={(e) => setFormData((prev) => ({ ...prev, officeName: e.target.value }))}
                    required
                    disabled={authLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@office.gov.np"
                    value={formData.email}
                    onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                    required
                    disabled={authLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="•••••••• (min 6 characters)"
                    value={formData.password}
                    onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                    required
                    minLength={6}
                    disabled={authLoading}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={authLoading}>
                  {authLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Create Account &amp; Request Access
                </Button>
              </form>
            )}

            <Separator className="my-6" />
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => {
                setIsLogin(!isLogin);
                setAuthError("");
                setFormData({ email: "", password: "", fullName: "", officeName: "" });
              }}
            >
              {isLogin ? "Need an account? Sign Up" : "Already have an account? Sign In"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render pending verification screen
  if (accessStatus === "pending") {
    return (
      <div className="min-h-screen bg-[#f3f7f8] flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 rounded-xl bg-amber-500/20 p-3 text-amber-600">
              <Shield className="size-8" />
            </div>
            <CardTitle className="text-xl">Verification Pending</CardTitle>
            <CardDescription>
              Access to the Bid Evaluation System requires approval from <strong>Sudip Hayu</strong> (<code>sudiphayu@gmail.com</code>).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <AlertDescription className="text-sm">
                Your access request has been submitted. You will be able to enter the workspace once the Super Admin approves your request.
              </AlertDescription>
            </Alert>

            <div className="space-y-2 text-sm text-slate-600">
              <p><strong>Email:</strong> {user?.email}</p>
              <p><strong>Name:</strong> {user?.user_metadata?.full_name || "Not provided"}</p>
              <p><strong>Office:</strong> {user?.user_metadata?.office_name || "Not provided"}</p>
            </div>

            <div className="flex flex-col gap-2">
              <Button onClick={handleRefreshStatus} className="w-full">
                <RefreshCw className="mr-2 h-4 w-4" /> Refresh Status
              </Button>
              <Button variant="outline" onClick={handleSignOut} className="w-full">
                <LogOut className="mr-2 h-4 w-4" /> Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render the evaluation workspace with Super Admin top bar additions
  return (
    <EvaluationWorkspaceWithAdminControls
      user={user}
      accessStatus={accessStatus}
      showApprovalModal={showApprovalModal}
      setShowApprovalModal={setShowApprovalModal}
      pendingUsers={pendingUsers}
      loadingApprovals={loadingApprovals}
      pendingCount={pendingCount}
      fetchPendingUsers={fetchPendingUsers}
      handleApprove={handleApprove}
      handleRevoke={handleRevoke}
    />
  );
}

function EvaluationWorkspaceWithAdminControls({
  user,
  accessStatus,
  showApprovalModal,
  setShowApprovalModal,
  pendingUsers,
  loadingApprovals,
  pendingCount,
  fetchPendingUsers,
  handleApprove,
  handleRevoke,
}: {
  user: { id: string; email: string; user_metadata?: { full_name?: string; office_name?: string } } | null;
  accessStatus: AccessStatus;
  showApprovalModal: boolean;
  setShowApprovalModal: (show: boolean) => void;
  pendingUsers: PendingUser[];
  loadingApprovals: boolean;
  pendingCount: number;
  fetchPendingUsers: () => Promise<void>;
  handleApprove: (userId: string) => Promise<void>;
  handleRevoke: (userId: string) => Promise<void>;
}) {
  const isSuperAdmin = user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL;

  return (
    <>
      {/* The EvaluationWorkspace will be rendered by the child component */}
      <EvaluationWorkspaceWrapper
        isSuperAdmin={isSuperAdmin}
        showApprovalModal={showApprovalModal}
        setShowApprovalModal={setShowApprovalModal}
        pendingUsers={pendingUsers}
        loadingApprovals={loadingApprovals}
        pendingCount={pendingCount}
        fetchPendingUsers={fetchPendingUsers}
        handleApprove={handleApprove}
        handleRevoke={handleRevoke}
      />
    </>
  );
}

// Wrapper component that injects the Super Admin controls into the workspace header
function EvaluationWorkspaceWrapper({
  isSuperAdmin,
  showApprovalModal,
  setShowApprovalModal,
  pendingUsers,
  loadingApprovals,
  pendingCount,
  fetchPendingUsers,
  handleApprove,
  handleRevoke,
}: {
  isSuperAdmin: boolean;
  showApprovalModal: boolean;
  setShowApprovalModal: (show: boolean) => void;
  pendingUsers: PendingUser[];
  loadingApprovals: boolean;
  pendingCount: number;
  fetchPendingUsers: () => Promise<void>;
  handleApprove: (userId: string) => Promise<void>;
  handleRevoke: (userId: string) => Promise<void>;
}) {
  return (
    <>
      <EvaluationWorkspace />
      {isSuperAdmin && (
        <UserApprovalsModal
          isOpen={showApprovalModal}
          onClose={() => setShowApprovalModal(false)}
          pendingUsers={pendingUsers}
          loading={loadingApprovals}
          onRefresh={fetchPendingUsers}
          onApprove={handleApprove}
          onRevoke={handleRevoke}
        />
      )}
      {isSuperAdmin && (
        <SuperAdminTopBar
          pendingCount={pendingCount}
          onOpenApprovals={() => {
            fetchPendingUsers();
            setShowApprovalModal(true);
          }}
        />
      )}
    </>
  );
}

// Super Admin top bar button - injected via portal
function SuperAdminTopBar({
  pendingCount,
  onOpenApprovals,
}: {
  pendingCount: number;
  onOpenApprovals: () => void;
}) {
  return (
    <div
      style={{
        position: 'fixed',
        top: '60px',
        right: '24px',
        zIndex: 9999,
        pointerEvents: 'none',
      }}
    >
      <div style={{ pointerEvents: 'auto' }}>
        <Button
          onClick={onOpenApprovals}
          className="rounded-xl bg-teal-800 px-3 py-2 text-sm font-semibold text-white flex items-center gap-2 shadow-lg"
          variant="default"
          size="default"
        >
          <Users className="size-4" />
          <span>User Approvals</span>
          {pendingCount > 0 && (
            <Badge className="bg-amber-500 text-amber-900" variant="default">
              {pendingCount}
            </Badge>
          )}
        </Button>
      </div>
    </div>
  );
}

// User Approvals Modal
function UserApprovalsModal({
  isOpen,
  onClose,
  pendingUsers,
  loading,
  onRefresh,
  onApprove,
  onRevoke,
}: {
  isOpen: boolean;
  onClose: () => void;
  pendingUsers: PendingUser[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onApprove: (userId: string) => Promise<void>;
  onRevoke: (userId: string) => Promise<void>;
}) {
  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Users className="size-5 text-teal-700" />
              User Approvals
            </span>
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
            </div>
          ) : pendingUsers.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              No access requests found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">#</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Office</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead className="w-32">Status</TableHead>
                    <TableHead className="w-48">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingUsers.map((u, index) => (
                    <TableRow key={u.user_id}>
                      <TableCell className="text-sm font-medium">{index + 1}</TableCell>
                      <TableCell className="font-medium">{u.full_name || "—"}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>{u.office_name || "—"}</TableCell>
                      <TableCell className="text-sm text-slate-500">
                        {new Date(u.requested_at).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={u.is_approved ? "default" : "secondary"}
                          className={u.is_approved ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}
                        >
                          {u.is_approved ? "Approved" : "Pending"}
                        </Badge>
                        {u.is_approved && u.approved_at && (
                          <div className="text-xs text-slate-400 mt-1">
                            {new Date(u.approved_at).toLocaleDateString()}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {u.is_approved ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-rose-600 border-rose-200 hover:bg-rose-50"
                              onClick={() => onRevoke(u.user_id)}
                            >
                              Revoke
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              className="bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => onApprove(u.user_id)}
                            >
                              Approve
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}