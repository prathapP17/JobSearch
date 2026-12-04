// Offline tests use made-up hostnames (*.test) with a mocked fetch; resolve them to a public
// documentation address so the private-address guard can be exercised without real DNS.
import { setAddressResolver } from "@/services/http/address-guard";

setAddressResolver(async (host) => (/^(localhost|.*\.internal)$/.test(host) ? ["127.0.0.1"] : ["93.184.216.34"]));
