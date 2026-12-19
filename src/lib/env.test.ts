import {describe,expect,it} from "vitest";
import {getServerEnv} from "./env";
describe("server environment",()=>{it("allows local startup before optional integrations are configured",()=>{expect(()=>getServerEnv()).not.toThrow();});});
