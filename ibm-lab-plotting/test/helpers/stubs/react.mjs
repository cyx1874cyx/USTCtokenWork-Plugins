export const useState = (value) => [typeof value === "function" ? value() : value, () => {}];
export const useEffect = () => {};
export const useLayoutEffect = () => {};
export const useCallback = (fn) => fn;
export const useMemo = (fn) => fn();
export const useRef = (value) => ({ current: value });
export const useId = () => "test-id";
