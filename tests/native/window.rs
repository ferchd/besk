use super::*;
#[test]
fn validates_dimensions_and_titles() {
    assert!(dimensions(800, 600).is_ok());
    assert!(dimensions(0, 600).is_err());
    assert!(dimensions(16385, 600).is_err());
    assert!(title_valid("Besk").is_ok());
    assert!(title_valid("a\0b").is_err());
}
#[test]
fn rejects_unknown_fields() {
    assert!(serde_json::from_str::<Command>(r#"{"op":"show","id":1,"extra":1}"#).is_err());
    assert!(serde_json::from_str::<Command>(r#"{"op":"show","id":1}"#).is_ok());
}
