module.exports = {
  packagerConfig: {
    executableName: "SealSkin"
  },
  makers: [
    {
      name: "@electron-forge/maker-squirrel",
      config: {
        name: "sealskin"
      }
    },
    {
      name: "@electron-forge/maker-zip",
      platforms: ["win32"]
    }
  ]
};
