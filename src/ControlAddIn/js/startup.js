// Initialize the Tetris game in the BC control add-in container
var controlAddIn = document.getElementById('controlAddIn');
if (controlAddIn) {
    TetrisGame.init(controlAddIn);
}

// Notify Business Central that the control add-in is ready
Microsoft.Dynamics.NAV.InvokeExtensibilityMethod('OnReady', []);
