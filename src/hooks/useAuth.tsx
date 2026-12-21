import { useAuthContext } from "@/contexts/AuthContext";
import { useNavigate } from "@/lib/navigation";

export function useAuth() {
  const { 
    user, 
    session, 
    loading, 
    isApproved, 
    hasActivePlan, 
    planDaysRemaining,
    isAdmin,
    trialDaysRemaining,
    isTrialActive,
    signOut: contextSignOut 
  } = useAuthContext();
  const navigate = useNavigate();

  const signOut = async () => {
    await contextSignOut();
    navigate("/login");
  };

  // User has access if: admin OR has active plan OR is in trial period
  const hasAccess = isAdmin || hasActivePlan || isTrialActive;

  return {
    user,
    session,
    loading,
    isApproved,
    hasActivePlan,
    planDaysRemaining,
    isAdmin,
    trialDaysRemaining,
    isTrialActive,
    hasAccess,
    signOut
  };
}
