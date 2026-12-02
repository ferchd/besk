use napi::{bindgen_prelude::AsyncTask, Env, Error, Result, Task};
use rfd::{FileDialog, MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
};

static ACTIVE: AtomicBool = AtomicBool::new(false);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Filter {
    name: String,
    extensions: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Request {
    kind: Kind,
    title: String,
    #[serde(default)]
    directory: Option<String>,
    #[serde(default)]
    default_name: Option<String>,
    #[serde(default)]
    filters: Vec<Filter>,
    #[serde(default)]
    message: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Kind {
    OpenFile,
    OpenFiles,
    OpenDirectory,
    SaveFile,
    Message,
    Confirm,
}

fn invalid(reason: &str) -> Error {
    Error::from_reason(reason.to_owned())
}

fn valid_text(value: &str, limit: usize) -> bool {
    !value.contains('\0') && value.len() <= limit
}

fn validate(request: &Request) -> Result<()> {
    if request.title.is_empty() || !valid_text(&request.title, 4096) {
        return Err(invalid("Invalid dialog title"));
    }
    if request
        .directory
        .as_ref()
        .is_some_and(|value| value.is_empty() || !valid_text(value, 32768))
        || request
            .default_name
            .as_ref()
            .is_some_and(|value| value.is_empty() || !valid_text(value, 4096))
    {
        return Err(invalid("Invalid dialog path or filename"));
    }
    if request.filters.len() > 32
        || request.filters.iter().any(|filter| {
            filter.name.is_empty()
                || !valid_text(&filter.name, 256)
                || filter.extensions.is_empty()
                || filter.extensions.len() > 32
                || filter.extensions.iter().any(|ext| {
                    ext.is_empty()
                        || ext.len() > 32
                        || !ext.bytes().all(|b| b.is_ascii_alphanumeric())
                })
        })
    {
        return Err(invalid("Invalid dialog filters"));
    }
    match request.kind {
        Kind::Message | Kind::Confirm => {
            if request
                .message
                .as_ref()
                .is_none_or(|value| !valid_text(value, 16384))
                || request.directory.is_some()
                || request.default_name.is_some()
                || !request.filters.is_empty()
            {
                return Err(invalid("Invalid message dialog options"));
            }
        }
        _ => {
            if request.message.is_some()
                || (!matches!(request.kind, Kind::SaveFile) && request.default_name.is_some())
                || (matches!(request.kind, Kind::OpenDirectory) && !request.filters.is_empty())
            {
                return Err(invalid("Invalid file dialog options"));
            }
        }
    }
    Ok(())
}

fn path_value(path: Option<PathBuf>) -> Result<Value> {
    match path {
        None => Ok(Value::Null),
        Some(path) => path
            .into_os_string()
            .into_string()
            .map(|path| json!(path))
            .map_err(|_| invalid("Selected path is not valid Unicode")),
    }
}

pub struct DialogTask {
    request: Request,
}

impl Drop for DialogTask {
    fn drop(&mut self) {
        ACTIVE.store(false, Ordering::Release);
    }
}

impl Task for DialogTask {
    type Output = String;
    type JsValue = String;

    fn compute(&mut self) -> Result<Self::Output> {
        let request = &self.request;
        let value = match request.kind {
            Kind::Message | Kind::Confirm => {
                let confirm = matches!(request.kind, Kind::Confirm);
                let result = MessageDialog::new()
                    .set_title(&request.title)
                    .set_description(request.message.as_deref().unwrap_or_default())
                    .set_level(MessageLevel::Info)
                    .set_buttons(if confirm {
                        MessageButtons::YesNo
                    } else {
                        MessageButtons::Ok
                    })
                    .show();
                if confirm {
                    json!(result == MessageDialogResult::Yes)
                } else {
                    Value::Null
                }
            }
            _ => {
                let mut dialog = FileDialog::new().set_title(&request.title);
                if let Some(directory) = &request.directory {
                    dialog = dialog.set_directory(directory);
                }
                if let Some(name) = &request.default_name {
                    dialog = dialog.set_file_name(name);
                }
                for filter in &request.filters {
                    let extensions: Vec<&str> =
                        filter.extensions.iter().map(String::as_str).collect();
                    dialog = dialog.add_filter(&filter.name, &extensions);
                }
                match request.kind {
                    Kind::OpenFile => path_value(dialog.pick_file())?,
                    Kind::OpenDirectory => path_value(dialog.pick_folder())?,
                    Kind::SaveFile => path_value(dialog.save_file())?,
                    Kind::OpenFiles => match dialog.pick_files() {
                        None => Value::Null,
                        Some(paths) => Value::Array(
                            paths
                                .into_iter()
                                .map(|path| path_value(Some(path)))
                                .collect::<Result<Vec<_>>>()?,
                        ),
                    },
                    _ => unreachable!(),
                }
            }
        };
        Ok(value.to_string())
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output)
    }
}

pub fn task(message: &str) -> Result<AsyncTask<DialogTask>> {
    if message.len() > 65536 {
        return Err(invalid("Dialog request too large"));
    }
    let request: Request =
        serde_json::from_str(message).map_err(|error| Error::from_reason(error.to_string()))?;
    validate(&request)?;
    if ACTIVE
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return Err(invalid("A dialog is already active"));
    }
    Ok(AsyncTask::new(DialogTask { request }))
}

#[cfg(test)]
#[path = "../../tests/native/dialog.rs"]
mod tests;
