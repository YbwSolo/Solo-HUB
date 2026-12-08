const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;
  const PE = await import("pe-library");
  const ResEdit = await import("resedit");
  const info = context.packager.appInfo;
  const exePath = path.join(context.appOutDir, `${info.productFilename}.exe`);
  const exe = PE.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = PE.NtExecutableResource.from(exe);
  const icon = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(context.packager.projectDir, "build", "icon.ico")));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const target = groups[0] ?? { id: 1, lang: 1033 };
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, target.id, target.lang, icon.icons.map((item) => item.data));
  const version = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const [major, minor, patch] = info.version.split(".").map((n) => parseInt(n, 10) || 0);
  const lang = version.getAllLanguagesForStringValues()[0] ?? { lang: 1033, codepage: 1200 };
  version.setFileVersion(major, minor, patch, 0, lang.lang);
  version.setProductVersion(major, minor, patch, 0, lang.lang);
  version.setStringValues(lang, {
    ProductName: info.productName,
    FileDescription: info.productName,
    CompanyName: info.companyName || "Solo Designs",
    InternalName: info.productName,
    OriginalFilename: `${info.productFilename}.exe`,
    LegalCopyright: `Copyright ${new Date().getFullYear()} Solo Designs`,
    FileVersion: info.version,
    ProductVersion: info.version,
  });
  version.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
};
