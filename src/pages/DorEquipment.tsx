import { useNavigate } from "react-router-dom";
import DorEquipmentCalculator from "@/components/DorEquipmentCalculator";
import "@/DorEquipment.css";

/** Standalone DoR equipment rate calculator page (/dor-equipment). */
export default function DorEquipment() {
  const navigate = useNavigate();
  return <DorEquipmentCalculator onBack={() => navigate("/pms")} />;
}
