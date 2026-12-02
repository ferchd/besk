use super::*;

#[test]
fn rejects_invalid_options_without_opening_dialog() {
    for input in [
        r#"{"kind":"openFile","title":""}"#,
        r#"{"kind":"openFile","title":"Open","filters":[{"name":"All","extensions":["*"]}]}"#,
        r#"{"kind":"message","title":"Message"}"#,
        r#"{"kind":"openDirectory","title":"Folder","defaultName":"x"}"#,
        r#"{"kind":"confirm","title":"Confirm","message":"x","unknown":true}"#,
    ] {
        assert!(task(input).is_err(), "{input}");
    }
}

#[test]
fn accepts_valid_options_and_serializes_cancellation() {
    let request: Request = serde_json::from_str(
        r#"{"kind":"openFile","title":"Open","filters":[{"name":"Text","extensions":["txt"]}]}"#,
    )
    .unwrap();
    assert!(validate(&request).is_ok());
    assert_eq!(path_value(None).unwrap(), Value::Null);
}
