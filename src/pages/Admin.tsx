import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminRole } from "@/hooks/useAdminRole";
import { AdminCommandCenter } from "@/components/admin/AdminCommandCenter";
import { CubeLoader } from "@/components/ui/cube-loader";
import { toast } from "sonner";

const Admin = () => {
  const { isAdmin, loading } = useAdminRole();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !isAdmin) {
      toast.error("Access Denied - Admin only");
      navigate("/");
    }
  }, [isAdmin, loading, navigate]);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[hsl(220,20%,6%)]">
        <CubeLoader size={50} />
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return <AdminCommandCenter />;
};

export default Admin;
