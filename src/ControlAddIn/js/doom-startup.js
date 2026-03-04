var controlAddIn = document.getElementById('controlAddIn');
if (controlAddIn) {
    DoomGame.init(controlAddIn);
}
Microsoft.Dynamics.NAV.InvokeExtensibilityMethod('OnReady', []);
