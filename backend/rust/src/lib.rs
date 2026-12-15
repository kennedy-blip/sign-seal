pub const ZERO_HASH: &str = "0000000000000000000000000000000000000000000000000000000000000000";
pub fn map_field_rect_to_page_points(x0:u32,y0:u32,x1:u32,y1:u32,width:f64,height:f64)->(f64,f64,f64,f64){
    (width*x0 as f64/1_000_000.0,height*y0 as f64/1_000_000.0,width*x1 as f64/1_000_000.0,height*y1 as f64/1_000_000.0)
}
#[cfg(test)] mod tests { use super::*; #[test] fn maps_normalized_rect(){assert_eq!(map_field_rect_to_page_points(0,0,1_000_000,1_000_000,612.0,792.0),(0.0,0.0,612.0,792.0));}}
