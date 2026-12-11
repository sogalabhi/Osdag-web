import { useState, useEffect, useContext } from "react";
import { Modal, Input, Button } from "antd";
import { toast } from "react-toastify";
import { ModuleContext } from "../../../context/ModuleState";
import { useAuth } from "../../../context/AuthContext";
import { MISSING_PARAMETERS_MESSAGE, validateCustomMaterial } from "../utils/customMaterialValidation";

const FieldError = ({ message }) =>
  message ? (
    <div role="alert" style={{ color: "#c62828", fontSize: "12px", margin: "-8px 0 0 132px" }}>
      {message}
    </div>
  ) : null;

const CustomMaterialModal = ({
  showModal,
  setShowModal,
  setInputValues,
  inputValues,
  type = "supported",
  // The dialog field the new grade goes to; by default the material row of `type`.
  field,
  materialList: materialsFromParent,
  onRefetchModuleOptions,
}) => {
  const targetField = field ?? `${type}_material`;
  const {
    manageDesignPreferences,
    manageCustomMaterials,
  } = useContext(ModuleContext);
  const materialList = materialsFromParent ?? [];
  const [inputs, setInputs] = useState({
    fy_20: "",
    fy_20_40: "",
    fy_40: "",
    fu: "",
  });
  const [grade, setGrade] = useState("Cus____");
  const { isGuest } = useAuth();
  const canSaveToDatabase = !isGuest;
  const { errors: fieldErrors } = validateCustomMaterial(inputs);
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  useEffect(() => {
    let arr = "Cus____".split("_");
    if (inputs.fy_20 !== "") arr[1] = inputs.fy_20;
    if (inputs.fy_20_40 !== "") arr[2] = inputs.fy_20_40;
    if (inputs.fy_40 !== "") arr[3] = inputs.fy_40;
    if (inputs.fu !== "") arr[4] = inputs.fu;

    setGrade(arr.join("_"));
  }, [inputs]);

  const handleSubmit = async (inCache = true) => {
    const { errors, complete } = validateCustomMaterial(inputs);
    if (Object.keys(errors).length > 0) {
      toast.error(Object.values(errors)[0]);
      return;
    }
    if (!complete) {
      toast.warning(MISSING_PARAMETERS_MESSAGE);
      return;
    }

    if (inCache) {
      const key = "osdag-custom-materials";
      const customSectionData = {
        id: Math.round(Math.random() * 1000),
        Grade: grade,
        Yield_Stress_less_than_20: parseInt(inputs.fy_20),
        Yield_Stress_between_20_and_neg40: parseInt(inputs.fy_20_40),
        Yield_Stress_greater_than_40: parseInt(inputs.fy_40),
        Ultimate_Tensile_Stress: parseInt(inputs.fu),
        Elongation: null,
      };

      const prevData = JSON.parse(localStorage.getItem("osdag-custom-materials"));

      const presentItemsInCaches = [
        ...(prevData || []).filter((item) => item.Grade === grade),
        ...materialList.filter((item) => item.Grade === grade),
      ];

      if (presentItemsInCaches.length > 0) {
        toast.info("The material is already present");
        setShowModal(false);
        setGrade("Cus____");
        setInputs({
          fy_20: "",
          fy_20_40: "",
          fy_40: "",
          fu: "",
        });
        return;
      }

      const newData = prevData ? [...prevData, customSectionData] : [customSectionData];

      localStorage.setItem(key, JSON.stringify(newData));
      toast.success("Data added successfully");
      setInputValues({ ...inputValues, [targetField]: grade });

      manageDesignPreferences("material_update", {
        materialType: type,
        materialData: customSectionData,
      });
      onRefetchModuleOptions?.();
    } else {
      const saved = await handleCustomMat();
      if (!saved) {
        return;
      }
    }

    setShowModal(false);
    setGrade("Cus____");
    setInputs({
      fy_20: "",
      fy_20_40: "",
      fy_40: "",
      fu: "",
    });
  };

  const handleCustomMat = async () => {
    const result = await manageCustomMaterials("add", {
      grade,
      inputs,
      type,
    });
    if (result?.success === true) {
      setInputValues({ ...inputValues, [targetField]: grade });
      manageDesignPreferences("material_update", {
        materialType: type,
        materialData: result?.data?.data ?? result?.data ?? { Grade: grade, ...inputs },
      });
      onRefetchModuleOptions?.();
      toast.success("Material added successfully.");
      return true;
    }
    toast.error(result?.error || "Failed to add custom material.");
    return false;
  };

  const handleCancel = () => {
    setShowModal(false);
    setGrade("Cus____");
    setInputs({
      fy_20: "",
      fy_20_40: "",
      fy_40: "",
      fu: "",
    });
  };

  return (
    <Modal
      title="Custom Material"
      open={showModal}
      onCancel={handleCancel}
      width={380}
      footer={[
        <Button key="cancel" onClick={handleCancel}>
          Cancel
        </Button>,
        <Button
          key="db"
          type="dashed"
          onClick={() => handleSubmit(false)}
          disabled={!canSaveToDatabase || hasFieldErrors}
        >
          Save to database
        </Button>,
      ]}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "8px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <label style={{ width: "120px", fontWeight: 500, fontSize: "13px" }}>Grade:</label>
          <Input
            value={grade}
            disabled
            style={{ flex: 1, backgroundColor: "#f5f5f5", color: "#333" }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <label style={{ width: "120px", fontWeight: 500, fontSize: "13px" }}>Fy (&lt; 20mm):</label>
          <Input
            value={inputs.fy_20}
            onChange={(e) => setInputs({ ...inputs, fy_20: e.target.value })}
            status={fieldErrors.fy_20 ? "error" : undefined}
            style={{ flex: 1 }}
          />
        </div>
        <FieldError message={fieldErrors.fy_20} />
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <label style={{ width: "120px", fontWeight: 500, fontSize: "13px" }}>Fy (20-40mm):</label>
          <Input
            value={inputs.fy_20_40}
            onChange={(e) => setInputs({ ...inputs, fy_20_40: e.target.value })}
            status={fieldErrors.fy_20_40 ? "error" : undefined}
            style={{ flex: 1 }}
          />
        </div>
        <FieldError message={fieldErrors.fy_20_40} />
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <label style={{ width: "120px", fontWeight: 500, fontSize: "13px" }}>Fy (&gt; 40mm):</label>
          <Input
            value={inputs.fy_40}
            onChange={(e) => setInputs({ ...inputs, fy_40: e.target.value })}
            status={fieldErrors.fy_40 ? "error" : undefined}
            style={{ flex: 1 }}
          />
        </div>
        <FieldError message={fieldErrors.fy_40} />
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <label style={{ width: "120px", fontWeight: 500, fontSize: "13px" }}>Fu:</label>
          <Input
            value={inputs.fu}
            onChange={(e) => setInputs({ ...inputs, fu: e.target.value })}
            status={fieldErrors.fu ? "error" : undefined}
            style={{ flex: 1 }}
          />
        </div>
        <FieldError message={fieldErrors.fu} />
      </div>
    </Modal>
  );
};

export default CustomMaterialModal;
