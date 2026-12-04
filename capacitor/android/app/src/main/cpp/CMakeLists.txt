cmake_minimum_required(VERSION 3.22.1)
project(native_audio_key LANGUAGES CXX)

add_library(native_audio_key SHARED
    native_audio_key.cpp
    native_audio_key_material.cpp
)

target_compile_features(native_audio_key PRIVATE cxx_std_17)
target_compile_options(native_audio_key PRIVATE
    -fvisibility=hidden
    -fvisibility-inlines-hidden
)
set_target_properties(native_audio_key PROPERTIES
    CXX_VISIBILITY_PRESET hidden
    VISIBILITY_INLINES_HIDDEN YES
)

if(CMAKE_BUILD_TYPE STREQUAL "Release" OR CMAKE_BUILD_TYPE STREQUAL "RelWithDebInfo")
    target_link_options(native_audio_key PRIVATE -Wl,-s)
endif()
