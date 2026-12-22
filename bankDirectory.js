// OJK, Daftar Alamat Kantor Pusat, Juni 2026. Sheet 1, columns B and C.
// https://ojk.go.id/id/kanal/perbankan/data-dan-statistik/Pages/Daftar-Alamat-Kantor-Pusat-Bank-Umum-Dan-Syariah.aspx
// https://ojk.go.id/id/kanal/perbankan/data-dan-statistik/Pages/Daftar-Alamat-Kantor-Pusat-BPR.aspx
// https://ojk.go.id/id/kanal/perbankan/data-dan-statistik/Pages/Daftar-Alamat-Kantor-Pusat-BPRS.aspx
import banks from "./banks.json" with { type: "json" };
const aliases = {
  "002": "BRI",
  "008": "Mandiri",
  "009": "BNI",
  "014": "BCA",
  200: "BTN",
  451: "BSI",
  501: "blu BCA Digital",
  213: "Jenius",
  405: "BSN",
  "019": "Panin",
  542: "Jago",
  535: "SeaBank",
};
export const bankNames = new Set(banks.map(([, name]) => name));
export const directory = banks.map(([code, name]) => {
  const alias = aliases[code] || "";
  const search = [
    code,
    name,
    alias,
    name.replace(
      /bank (?:perekonomian|perkreditan) rakyat( syariah)?/gi,
      (_, s) => (s ? "BPRS" : "BPR"),
    ),
  ]
    .join(" ")
    .toLowerCase();
  return { code, name, alias, search };
});
