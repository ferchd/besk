#![deny(unsafe_code)]

use napi_derive::napi;

#[cfg(any(target_os = "windows", target_os = "linux"))]
mod window;

#[cfg(any(target_os = "windows", target_os = "linux"))]
mod dialog;

#[napi]
pub fn abi_version() -> u32 {
    2
}

#[napi]
pub fn dispatch(message: String) -> napi::Result<String> {
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
        window::dispatch(&message).map_err(napi::Error::from_reason)
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = message;
        Err(napi::Error::from_reason(
            "Besk Window: unsupported platform",
        ))
    }
}

#[napi]
pub fn poll_events() -> napi::Result<String> {
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
        window::poll_events().map_err(napi::Error::from_reason)
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        Ok("[]".into())
    }
}

#[cfg(any(target_os = "windows", target_os = "linux"))]
#[napi]
pub fn open_dialog(
    message: String,
) -> napi::Result<napi::bindgen_prelude::AsyncTask<dialog::DialogTask>> {
    dialog::task(&message)
}
