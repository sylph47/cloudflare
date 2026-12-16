import * as React from "react";

export interface SmartNumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: number | "";
  onChange: (val: number | "") => void;
  min?: number;
  max?: number;
  defaultValue: number;
  clearableDefaults?: number[];
}

export const SmartNumberInput: React.FC<SmartNumberInputProps> = ({
  value,
  onChange,
  min,
  max,
  defaultValue,
  clearableDefaults,
  className,
  id,
  disabled,
  required,
  ...props
}) => {
  // Local string value to allow typing empty strings and partial values without instant validation
  const [localValue, setLocalValue] = React.useState<string>(
    value !== undefined && value !== null && value !== "" ? value.toString() : ""
  );

  // Sync with outer changes
  React.useEffect(() => {
    if (value === "" || value === undefined || value === null) {
      if (localValue !== "") {
        setLocalValue("");
      }
    } else {
      const parsedLocal = parseFloat(localValue);
      if (isNaN(parsedLocal) || parsedLocal !== value) {
        setLocalValue(value.toString());
      }
    }
  }, [value]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const currentNum = parseFloat(localValue);
    const defaults = clearableDefaults || [
      0,
      1,
      defaultValue,
      ...(min !== undefined ? [min] : []),
    ];

    // If the value is a default starting/minimum value, temporarily clear input
    if (!isNaN(currentNum) && defaults.includes(currentNum)) {
      setLocalValue("");
      onChange("");
    }

    if (props.onFocus) {
      props.onFocus(e);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLocalValue(raw);

    if (raw === "") {
      onChange("");
    } else {
      const parsed = parseFloat(raw);
      if (!isNaN(parsed)) {
        onChange(parsed);
      }
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    let finalNum = parseFloat(localValue);
    if (isNaN(finalNum)) {
      finalNum = defaultValue;
    }

    if (min !== undefined && finalNum < min) {
      finalNum = min;
    }
    if (max !== undefined && finalNum > max) {
      finalNum = max;
    }

    setLocalValue(finalNum.toString());
    onChange(finalNum);

    if (props.onBlur) {
      props.onBlur(e);
    }
  };

  return (
    <input
      type="number"
      value={localValue}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      disabled={disabled}
      className={className}
      id={id}
      required={required}
      {...props}
    />
  );
};
